export const FirebaseAuthentication = {
  signInWithGoogle: async (_options?: { useCredentialManager?: boolean }): Promise<{ credential?: { idToken?: string } }> => ({}),
  signOut: async () => {},
};
