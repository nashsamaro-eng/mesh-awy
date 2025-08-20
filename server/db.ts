
export const db = null; // Placeholder since we're not using database authentication

// Mock functions to prevent errors
export const mockStorage = {
  async getNotePackages() { return []; },
  async getNotePackageById() { return null; },
  async createNotePackage() { return null; },
  async createChatMessage() { return null; },
  async getChatMessages() { return []; }
};
