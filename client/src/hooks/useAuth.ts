import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export interface User {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  createdAt: string;
}

async function fetchUser(): Promise<{ user: User }> {
  const response = await fetch('/api/user', {
    credentials: 'include',
  });
  
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Unauthenticated');
    }
    throw new Error('Failed to fetch user');
  }
  
  return response.json();
}

async function logoutUser(): Promise<void> {
  const response = await fetch('/api/logout', {
    method: 'POST',
    credentials: 'include',
  });
  
  if (!response.ok) {
    throw new Error('Failed to logout');
  }
}

export function useAuth() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['user'],
    queryFn: fetchUser,
    retry: false,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const logoutMutation = useMutation({
    mutationFn: logoutUser,
    onSuccess: () => {
      queryClient.setQueryData(['user'], null);
      // Clear welcome animation flag so new users see the animation
      sessionStorage.removeItem('hasSeenWelcomeAnimation');
      // Force a page reload to completely reset state
      window.location.reload();
      toast({
        title: "Logged out",
        description: "You have been logged out successfully.",
      });
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Logout failed",
        description: error.message,
      });
    },
  });

  const logout = () => {
    logoutMutation.mutate();
  };

  const setUser = (user: User) => {
    queryClient.setQueryData(['user'], { user });
  };

  return {
    user: data?.user,
    isLoading,
    isAuthenticated: !!data?.user && !error,
    logout,
    setUser,
    isLoggingOut: logoutMutation.isPending,
  };
}