import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { uploadNotePackage } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { LoadingSpinner } from "./ui/loading-spinner";
import { SUBJECTS } from "@shared/schema";
import { Upload, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const uploadSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  subject: z.enum(SUBJECTS, { errorMap: () => ({ message: "Please select a subject" }) }),
  authorName: z.string().min(1, "Author name is required"),
  files: z.array(z.instanceof(File)).min(1, "At least one file is required").max(10, "Maximum 10 files allowed"),
});

type UploadFormData = z.infer<typeof uploadSchema>;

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

interface UploadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UploadModal({ open, onOpenChange }: UploadModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const form = useForm<UploadFormData>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      title: "",
      description: "",
      subject: undefined,
      authorName: user?.name || "",
      files: [],
    },
  });

  // Update author name when user changes
  useEffect(() => {
    if (user?.name) {
      form.setValue('authorName', user.name);
    }
  }, [user?.name, form]);

  const uploadMutation = useMutation({
    mutationFn: uploadNotePackage,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/note-packages'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user/notes'] });
      
      if (data.pendingNote) {
        toast({
          title: "Notes Submitted for Review!",
          description: "Your notes have been uploaded and are being reviewed by our team. They will be approved shortly.",
        });
      } else {
        toast({
          title: "Success!",
          description: "Your notes have been uploaded and approved successfully.",
        });
      }
      handleClose();
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: error.message,
      });
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newFiles = Array.from(event.target.files || []);
    const combinedFiles = [...selectedFiles, ...newFiles];
    
    if (combinedFiles.length > 10) {
      toast({
        variant: "destructive",
        title: "Too many files",
        description: "You can upload a maximum of 10 files. Please remove some files first.",
      });
      return;
    }
    
    setSelectedFiles(combinedFiles);
    form.setValue('files', combinedFiles);
    
    // Reset the input so the same file can be selected again if needed
    event.target.value = '';
  };

  const removeFile = (index: number) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
    form.setValue('files', newFiles);
  };

  const handleClose = () => {
    form.reset();
    setSelectedFiles([]);
    onOpenChange(false);
  };

  const onSubmit = (data: UploadFormData) => {
    uploadMutation.mutate(data);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload Study Notes</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subject *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value} data-testid="select-subject">
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a subject" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {SUBJECTS.map((subject) => (
                        <SelectItem key={subject} value={subject}>
                          {subjectLabels[subject]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Package Title *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g., Organic Chemistry - Chapter 3"
                      data-testid="input-title"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="authorName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your Name *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Enter your name"
                      data-testid="input-author"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Brief description of the notes content..."
                      data-testid="textarea-description"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="files"
              render={() => (
                <FormItem>
                  <FormLabel>Upload Notes (Max 10 files) *</FormLabel>
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-blue-400 transition-colors">
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      onChange={handleFileChange}
                      className="hidden"
                      id="fileInput"
                      data-testid="input-files"
                    />
                    <label htmlFor="fileInput" className="cursor-pointer">
                      <Upload className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                      <p className="text-slate-600">
                        {selectedFiles.length > 0 ? "Add more files" : "Click to upload or drag and drop"}
                      </p>
                      <p className="text-sm text-slate-500">
                        Images and PDFs • {selectedFiles.length}/10 files selected
                      </p>
                    </label>
                  </div>
                  
                  {selectedFiles.length > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-sm font-medium text-slate-700">Selected Files ({selectedFiles.length}/10)</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedFiles([]);
                            form.setValue('files', []);
                          }}
                          className="text-red-600 hover:text-red-700"
                          data-testid="button-clear-all"
                        >
                          Clear All
                        </Button>
                      </div>
                      <div className="space-y-2 max-h-32 overflow-y-auto">
                        {selectedFiles.map((file, index) => (
                          <div key={`${file.name}-${index}`} className="flex items-center justify-between bg-slate-50 p-2 rounded">
                            <span className="text-sm text-slate-600 truncate flex-1 mr-2">{file.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500">
                                {(file.size / 1024 / 1024).toFixed(2)} MB
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeFile(index)}
                                data-testid={`button-remove-file-${index}`}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={handleClose}
                disabled={uploadMutation.isPending}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={uploadMutation.isPending}
                data-testid="button-upload"
              >
                {uploadMutation.isPending ? (
                  <>
                    <LoadingSpinner size="sm" className="mr-2" />
                    Uploading...
                  </>
                ) : (
                  "Upload Notes"
                )}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
