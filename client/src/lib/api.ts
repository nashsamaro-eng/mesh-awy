import { apiRequest } from "./queryClient";

export interface UploadNotePackageData {
  title: string;
  description?: string;
  subject: string;
  authorName: string;
  files: File[];
}

export async function uploadNotePackage(data: UploadNotePackageData) {
  const formData = new FormData();
  formData.append('title', data.title);
  if (data.description) {
    formData.append('description', data.description);
  }
  formData.append('subject', data.subject);
  formData.append('authorName', data.authorName);
  
  data.files.forEach(file => {
    formData.append('files', file);
  });

  const response = await fetch('/api/note-packages', {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Upload failed');
  }

  return response.json();
}

export async function sendChatMessage(message: string) {
  const response = await apiRequest('POST', '/api/chat', { message });
  return response.json();
}
