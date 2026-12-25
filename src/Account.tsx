import type { ReactNode } from 'react';
import type { restore } from './restore';
import type { Profile } from './session';
import type { Mutation } from './workoutSync';

export type Account = {
  uid: string;
  name: string;
  signOut: () => Promise<void>;
  read: (prior: Profile) => ReturnType<typeof restore>;
  append: (event: Mutation) => Promise<void>;
  token: () => Promise<string>;
};

export type AccountProps = { children: (account?: Account) => ReactNode };

// Keep the original Expo web and iOS previews separate from Android accounts.
export function AccountGate({ children }: AccountProps) {
  return <>{children()}</>;
}
