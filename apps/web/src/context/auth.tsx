'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  onAuthStateChanged, 
  User as FirebaseUser, 
  signOut as firebaseSignOut 
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';

interface AuthContextType {
  user: FirebaseUser | null;
  loading: boolean;
  signOut: () => Promise<void>;
  getToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signOut: async () => {},
  getToken: async () => null,
});

export const useAuth = () => useContext(AuthContext);

// To match Clerk's hook naming for easier refactoring
export const useUser = () => {
  const { user, loading } = useAuth();
  
  const mappedUser = React.useMemo(() => {
    return user ? { 
      id: user.uid,
      primaryEmailAddress: { emailAddress: user.email },
      fullName: user.displayName || user.email?.split('@')[0],
      imageUrl: user.photoURL,
    } : null;
  }, [user]);

  return { 
    user: mappedUser, 
    isLoaded: !loading,
    isSignedIn: !!user
  };
};

const USER_SCOPED_STORAGE_KEYS = [
  'ats_scanning',
  'ats_result',
  'ats_resume_id',
  'ats_resume_name',
  'ats_target_job_title',
  'resumeUploaded',
  'userAvatarUrl',
  'emailVerified',
  'telegramVerified',
  'userProfile',
  'userName',
  'userEmail',
  'minSalary',
  'workTypes',
  'countries',
  'experienceLevel',
  'educationFilter',
  'jobSourceFilter',
  'targetJobRole',
  'needsProfileSetup',
];

function clearUserLocalStorage() {
  if (typeof window === 'undefined') return;
  for (const key of USER_SCOPED_STORAGE_KEYS) {
    localStorage.removeItem(key);
  }
}

export function FirebaseAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (typeof window !== 'undefined') {
        const previousUid = localStorage.getItem('active_uid');
        if (currentUser?.uid) {
          if (previousUid && previousUid !== currentUser.uid) {
            clearUserLocalStorage();
          }
          localStorage.setItem('active_uid', currentUser.uid);
        } else if (previousUid) {
          clearUserLocalStorage();
          localStorage.removeItem('active_uid');
        }
      }
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signOut = async () => {
    clearUserLocalStorage();
    if (typeof window !== 'undefined') {
      localStorage.removeItem('active_uid');
    }
    await firebaseSignOut(auth);
    router.push('/login');
  };

  const getToken = async () => {
    if (!user) return null;
    return await user.getIdToken();
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut, getToken }}>
      {children}
    </AuthContext.Provider>
  );
}
